import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req } from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { type RemoveByEmailInterface } from './users.service';
import type { UpdateUserData, UpdatePassword } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Get()
  //@UseGuards(JwtAuthGuard)
  findAll() {
    return this.usersService.findAll();
  }
  
  @Patch('password')
  @UseGuards(JwtAuthGuard)
  updatePassword(@Req() request: any, @Body() data: UpdatePassword) {
    console.log('click')
    return this.usersService.updatePassword(request.user.id, data);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  /*@Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    return this.usersService.update(+id, updateUserDto);
  }*/

  @Patch()
  @UseGuards(JwtAuthGuard)
  updateUser(@Req() request: any, @Body() data: UpdateUserData) {
    return this.usersService.updateUser(request.user.id, data);
  }


  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.usersService.remove(+id);
  }

  @Delete()
  //@UseGuards(JwtAuthGuard)
  removeByEmail(@Body() data: RemoveByEmailInterface) {
    return this.usersService.removeByEmail(data)
  }
}
